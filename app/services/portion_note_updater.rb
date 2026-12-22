class PortionNoteUpdater
  attr_reader :csv_path
  def initialize(csv_path:)
    @csv_path = csv_path
  end

  def run!
    updated_count = 0
    rows.each do |row|
      row = row.to_h
      is_portion = ActiveModel::Type::Boolean.new.cast(row["is_portion"])
      resource_id = row["URL"].split("/").last
      resource = change_set_persister.query_service.find_by(id: resource_id)
      change_set = ChangeSet.for(resource)
      change_set.validate(is_portion: is_portion)
      change_set_persister.save(change_set: change_set)
      updated_count += 1
    end
    updated_count
  end

  def rows
    @rows ||= CSV.read(csv_path, headers: true)
  end

  def change_set_persister
    ChangeSetPersister.default
  end
end
